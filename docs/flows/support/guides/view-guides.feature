@flow:SUP-GUIDE-VIEW @role:support @ui-verified
Feature: Search and view guides
  As a support user I want to find a guide and see their status so that I can help with their account.

  Background:
    Given I am signed in as a support user and I open the "Guides" tab of the support console

  Scenario: Support user sees guides
    Then I see "Guides" with each guide name, email and badges "Verified" and "Suspended"
    And when there are none I see "No guides yet."

  Scenario: Support user searches guides
    When I type a name or email in the search box
    Then only matching guides are listed

  Scenario: Loading state
    Then I see "Loading…" while the list loads
