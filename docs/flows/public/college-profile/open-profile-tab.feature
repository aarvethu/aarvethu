@flow:PUB-COL-PROFILE-TAB @role:public @ui-verified
Feature: Open a profile tab
  As a visitor I want to switch profile tabs so that I can read one topic at a time.

  Background:
    Given I am signed out and I open a college profile from the search results

  Scenario: Visitor opens a tab
    When I choose the "Fees" tab
    Then the "Fees" section is shown
    And the address in my browser records the chosen tab
    And the "Fees" tab is shown as selected

  Scenario: Visitor follows another tab
    When I choose "Placements"
    Then the "Placements" section replaces the previous section
    And choosing "Overview" returns to the summary

  Scenario: Gallery tab shows photos or an empty message
    When I choose the "Gallery" tab
    Then I see the campus photos or "No gallery photos yet" with "This college has not published campus photos."

  Scenario: Unknown tab in the address
    Given the address names a tab that does not exist
    When the profile opens
    Then the "Overview" tab is shown
    And no error is shown
