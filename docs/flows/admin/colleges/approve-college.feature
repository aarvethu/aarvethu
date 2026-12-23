@flow:ADM-COLLEGE-APPROVE @role:admin @ui-verified
Feature: Approve a college
  As a Super Admin I want to approve a submitted college so that it becomes a verified partner.

  Background:
    Given I am signed in as a Super Admin and I open the "College Management" tab of the Admin console

  Scenario: Admin approves a submitted college
    When I choose "Approve" on a submitted college
    Then I confirm the approval
    And the college becomes a verified partner

  Scenario: College is not awaiting review
    Then "Approve" is not offered

  Scenario: Approval fails
    Given the approval cannot be saved
    Then I see the reason in a message
    And the college stays as it was
