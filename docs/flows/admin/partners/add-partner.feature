@flow:ADM-PARTNER-ADD @role:admin @ui-verified
Feature: Add a landing partner
  As a Super Admin I want to add a partner to the landing rails so that its logo and link appear on the landing page.

  Background:
    Given I am signed in as a Super Admin and I open the "Landing Page" tab of the Admin console

  Scenario: Admin adds a partner
    When I choose "Add partner"
    Then I enter the "Title" and "Website URL"
    When I choose "Save"
    Then the button shows "Saving…" while it saves
    And I see "Partner added."
    And the partner appears in its rail as "Placeholder"

  Scenario: Website is normalised
    When I type a website without a prefix and leave the field
    Then I see "Saves as" followed by the full address

  Scenario: Title is missing
    When the title is empty
    Then I see "Title is required"
    And "Save" cannot be used

  Scenario: Title is too long
    When the title is over 120 characters
    Then I see "Title must be 120 characters or fewer"

  Scenario: Adding fails
    Given the partner cannot be saved
    Then I see "Could not add partner."
    And my form values stay filled
