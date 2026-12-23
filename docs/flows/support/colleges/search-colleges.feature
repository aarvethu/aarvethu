@flow:SUP-COL-VIEW @role:support @ui-verified
Feature: Search and view colleges
  As a support user I want to find a college and see its listing so that I can help it through review.

  Background:
    Given I am signed in as a support user and I open the "College Management" tab of the support console

  Scenario: Support user searches colleges
    Then I see "College Management"
    When I type a name, short name, city or email in "Search colleges"
    And I choose a "Listing type" or "Status filter"
    Then only matching colleges are listed
    And I see "No colleges match" with "Adjust the search or filters, or create a new college." when nothing matches

  Scenario: Support user pages through the list
    When I choose "Next" or "Previous"
    Then the next or previous set of colleges is shown

  Scenario: Support user opens one college
    When I choose "View details" on a college
    Then I see the college profile as the college sees it, with "← Back to colleges" to return

  Scenario: Visitor who is not support staff
    Given I am signed out
    When I open the support console
    Then I am asked to sign in as a support user
