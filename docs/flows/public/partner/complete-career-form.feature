@flow:PUB-APPLY-CAREER @role:public @missing-ui
Feature: Complete the Career Partner form
  As an applicant I want to complete the Career Partner form with a clear outcome.

  Background:
    Given I am on the public site and I open Partner With Us → Career Partner

  Scenario: Track fields
    When I select Career Partner
    Then I see these instructions: Choose Direct employer or Authorised recruiter. Require represented employer and authority for recruiters. Industry choices are Technology, Manufacturing, Education, Healthcare, Finance, Retail, Agriculture, Food processing, Services or Other.

  Scenario: Dependent questions
    When I choose the applicable options
    Then the form applies these rules: Internships require Paid, Unpaid or Both. Jobs require Full-time, Part-time or Contract. Campus hiring needs graduation year. Other requires details. Remote clears locations. On-site or Hybrid needs city and state. Select Engineering, Operations, Sales, Marketing, Finance, HR, Research or Other.

  Scenario: Missing answers
    When I omit an employer mandate or any visible follow-up for my selected opportunities
    Then I must correct the relevant field before review

  Scenario: Declaration
    When I reach the final review
    Then I must accept this statement: I am authorised to recruit, will disclose compensation accurately and will charge students no recruitment fees.

  Scenario: Consent refused
    When I leave the required declaration unticked
    Then I cannot submit and no access is granted
