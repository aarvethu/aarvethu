@flow:ADM-COLLEGE-CREATE @role:admin @ui-verified
Feature: Create a college with the full form
  As a Super Admin I want to add a college so that students can discover it.

  Background:
    Given I am signed in as a Super Admin and I open the "College Management" tab of the Admin console

  Scenario: Admin starts adding a college
    When I choose "Add college"
    Then I see the note that "Add college" starts with the listing type: a fast "Information Listing" or the 3-step "Verified Partner" wizard
    And I see "Login uses the official email + emailed OTP."
    When I fill the full form and submit
    Then the new college appears in the list as "Unpublished"

  Scenario: Required fields are missing
    When I submit with a required field empty
    Then the college is not created
    And I see which field is missing

  Scenario: Creating fails
    Given the college cannot be created
    Then I see the reason in a message
    And my form values stay filled
